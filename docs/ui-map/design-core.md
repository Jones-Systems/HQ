# Design core recovery (source only)

Start at Design → Projects in the desktop shell. Canvas, Flows, Compare and
Feedback are primary destinations. Inspiration groups References, Taste and
Components. Project tools contains Discovery, Imports, Requests and Runs.
See [routing and memory](design-chrome.md#routes) for palette, Back, item and
restored destinations. Navigation alone never launches work.

## Views and states

| Start | Follow the result | Boundary to check |
| --- | --- | --- |
| [Projects](surfaces-design.md#design-projects-gallery) | Search, sort, filter and open a saved project. Create a project, view and version inline. Return with All projects. | Source tiles show read-only catalog details. Version metadata alone supplies no captured pixels. Open canvas and Compare use project context. |
| [Screen folders](surfaces-design.md#design-screen-folders) | Add a folder and inspect the discovered collections. Select a project or create one and explicitly subscribe with Add & sync. | Refresh imports changes only for subscriptions. Stop syncing and Forget folder keep saved versions. The separate repository chooser serves discovery. |
| [Saved website](surfaces-design.md#design-project-website) | Link a website on a saved project. Reopen to edit, unlink or request a preview. | Saving updates a catalog entry. No website is hosted, fetched or validated for availability by saving the link. |
| [Sample](surfaces-design.md#design-sample-workspace) | With no saved projects, choose Explore the sample workspace. Navigate away and return. Leave sample restores the real workspace. | It starts only by choice. Session data and navigation are discarded on exit. No native folders or interactive sources are required. |
| [Canvas](surfaces-design.md#design-canvas) | Place versions, insert artboards, arrange frames, focus a flow and inspect a selected item or link. | Shift+C stores a board connection. Link screens can change a saved flow. Inspect the flow before repeating an uncertain save. |
| [Flows](surfaces-design.md#design-flows) | Create or edit a flow, choose a start, reorder screens and draw or type hotspot bounds. Open a screen from Storyboards, Outline or Board in Player. | Check exact saved versions, missing captures, broken links, stale saves and Undo edit. Comment opens a pinned review. Back to flow retains position. |
| [Compare](surfaces-design.md#design-compare) | Add versions, set roles, inspect Details, try Side by side, Before / after, Swipe and Matrix. | Pair layouts can fall back to the strip. Crossfade needs two different ready static captures of matching size and density. Its blend accepts no marks. |
| [Feedback](surfaces-design.md#design-annotations) | Pick a version, mark a point or region, edit and save a note. Choose Create request, then Open in Requests separately. | A stored capture, current mark and revision are required. Missing or uncertain receipts require checking Requests. Live Pick and Cite belong to the [workbench](design-chrome-interactive.md). |
| [Requests](surfaces-design.md#design-requests) and [Runs](surfaces-design.md#design-runs) | Inspect the selected draft, clarification and freeze steps, frozen packets, returned provenance and decisions. | A missing incoming draft warns. The returned comparison slot is unavailable here. Opening a packet never sends. A qualified destination and explicit confirmation are separate gates. |

## Shared consumers and verification gaps

SectionFrame presents scope and data provenance. SectionErrorBoundary can
retry a failed read for the active project. ProjectScope returns to Projects
where supplied. The shell can hide its duplicate when showing project context.
The Canvas selection uses the Design inspector slot. Project information,
[graph subject details](reference-graph.md) and the Components library have
separate layout owners.

[Components](surfaces-design.md#design-components) supplies a held blueprint,
read-only source props with local overrides, a token board and a motion proxy.
The desktop composition provides a clipboard callback with value fallback and
a motion study save callback. Neither establishes component script execution.
[References](references.md) and Taste have their own queue and selection paths.

All journeys here are **unverified** for this source. Use disposable synthetic
data when checking creation, revision changes, failed reads and return paths.
Include keyboard and disabled controls, narrow content, enlarged text and
spacing, both appearances and reduced motion. Dialog focus, picker cancellation,
preview bounds, persistence across restart and any connected delivery require
separate evidence. Earlier captures and tests cover only their named candidates.
