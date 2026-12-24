# Panels

## Which panel to edit

- [Settings parts](../../apps/desktop/src/settings/parts.tsx) owns Settings’ local `Panel`, row actions and disclosures. The desktop places the category row beside the page title.
- [Design chrome](design-chrome.md#hosted-mode) owns its inspector slot. [SecondaryPanel](../../modules/design/ui/src/secondary-panels.tsx) owns separately sized panes for the [consumers in the index](README.md#shared-consumers).
- [NavigationDivider](../../apps/desktop/src/shell/NavigationDivider.tsx) wraps the kit splitter for the permanent rail. A narrow window uses [Navigation](surfaces-overlays.md#narrow-navigation-sheet). [Work](work.md#enter-work) retains a details pane or dialog. [Social Calendar](social-calendar.md#calendar-to-library) hosts Brand in its status row. [Wiki](wiki.md) contributes its own navigation when mounted.

These consumers have separate state and focus behavior. Desktop reflow, focus recovery and native behavior remain **unverified**.
